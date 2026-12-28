const REALTIME_URL = 'wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini';
const SAMPLE_RATE = 24_000;
const MAX_AUDIO_BYTES = SAMPLE_RATE * 2 * 180;
const TIMEOUT_MS = 75_000;

function speechText(value) {
  return value.normalize('NFKC').toLocaleLowerCase('hr-HR')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function wav(chunks, bytes) {
  if (!bytes || bytes % 2 !== 0) throw new Error('invalid_pcm');
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(bytes + 36, 4);
  header.write('WAVEfmt ', 8); header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24); header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(bytes, 40);
  return Buffer.concat([header, ...chunks], bytes + 44);
}

function narrateOnce(text, key, customInstructions = '', safetyIdentifier = '') {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(REALTIME_URL, { headers: { Authorization: 'Bearer ' + key, ...(safetyIdentifier ? { 'OpenAI-Safety-Identifier': safetyIdentifier } : {}) } });
    const chunks = [];
    let bytes = 0, transcript = '', requested = false, settled = false;
    const cancelTimer = setTimeout(() => finish(new Error('timeout')), TIMEOUT_MS);
    function finish(error, result) {
      if (settled) return;
      settled = true;
      clearTimeout(cancelTimer);
      if (ws.readyState === 0 || ws.readyState === 1) ws.close();
      if (error) reject(error); else resolve(result);
    }
    const send = (payload) => ws.send(JSON.stringify(payload));
    ws.addEventListener('open', () => {
      try {
        send({ type: 'session.update', session: {
          type: 'realtime', output_modalities: ['audio'],
          audio: { input: { turn_detection: null }, output: {
            format: { type: 'audio/pcm', rate: SAMPLE_RATE }, voice: 'marin'
          } }
        } });
      } catch { finish(new Error('session_update')); }
    });
    ws.addEventListener('error', () => finish(new Error('socket_error')));
    ws.addEventListener('close', () => finish(new Error('socket_closed')));
    ws.addEventListener('message', ({ data }) => {
      if (settled || typeof data !== 'string') return;
      try {
        const event = JSON.parse(data);
        switch (event.type) {
          case 'session.updated':
            if (requested) break;
            requested = true;
            send({ type: 'conversation.item.create', item: {
              type: 'message', role: 'user', content: [
                { type: 'input_text', text: JSON.stringify({tekst:text}) }
              ]
            } });
            send({ type: 'response.create', response: {
              output_modalities: ['audio'],
              instructions: 'Ti si čitač, ne sugovornik. Pročitaj isključivo vrijednost polja tekst iz posljednje poruke, od prve do posljednje riječi, redom i doslovno, na standardnom hrvatskom. Ne izgovaraj oznake JSON-a. Ne smiješ izostaviti ni jednu riječ, preoblikovati rečenicu, dodati uvod ili zaključak. Uvijek doslovno pročitaj i pridjeve, brojeve i veznike. Govori prirodno i razgovijetno. Zamjenicu me izgovori kao hrvatsko me, ne kao mi. ' + customInstructions
            } });
            break;
          case 'response.output_audio.delta': {
            if (typeof event.delta !== 'string') throw new Error('invalid_delta');
            const chunk = Buffer.from(event.delta, 'base64');
            bytes += chunk.length;
            if (bytes > MAX_AUDIO_BYTES) throw new Error('audio_limit');
            chunks.push(chunk);
            break;
          }
          case 'response.output_audio_transcript.done':
            transcript = typeof event.transcript === 'string' ? event.transcript : '';
            break;
          case 'response.done':
            if (event.response?.status !== 'completed') throw new Error('response_incomplete');
            // Captions show the written answer; never play a paraphrase or truncated answer.
            if (!transcript) transcript = (event.response?.output || []).flatMap(item => item.content || []).filter(part => part.type === 'output_audio' || part.type === 'audio').map(part => part.transcript || '').join(' ');
            if (!transcript || speechText(transcript) !== speechText(text)) throw new Error('transcript_mismatch');
            finish(null, wav(chunks, bytes));
            break;
          case 'error':
            console.error('Realtime error code:', String(event.error?.code || event.error?.type || 'unknown').slice(0,100), 'param:', String(event.error?.param || '').slice(0,100));
            throw new Error('realtime_api_error');
        }
      } catch (error) { finish(error); }
    });
  });
}

// Realtime generates speech conversationally. Verify the transcript before
// returning any audio; if needed, retry in shorter carefully bounded chunks.
function splitText(text) {
  const matches = [...text.matchAll(/[.!?;](?:\s+|$)/g)];
  const candidates = matches.map(m => m.index + m[0].length).filter(i => i > text.length * .25 && i < text.length * .75);
  const mid = candidates.sort((a,b) => Math.abs(a-text.length/2)-Math.abs(b-text.length/2))[0];
  const split = mid || text.lastIndexOf(' ', Math.floor(text.length/2));
  if (split <= 0 || split >= text.length-1) return [];
  return [text.slice(0,split).trim(),text.slice(split).trim()];
}
export async function narrate(text, key, instructions = '', safetyIdentifier = '') {
  try { return await narrateOnce(text,key,instructions,safetyIdentifier); }
  catch (e) {
    if (e?.message !== 'transcript_mismatch') throw e;
    const parts = splitText(text);
    if (!parts.length) return narrateOnce(text,key,instructions,safetyIdentifier);
    const audio = await Promise.all(parts.map(async part => {
      try { return await narrateOnce(part,key,instructions,safetyIdentifier); }
      catch (err) {
        if (err?.message !== 'transcript_mismatch') throw err;
        return narrateOnce(part,key,instructions,safetyIdentifier);
      }
    }));
    const chunks = audio.map(a => a.subarray(44));
    return wav(chunks, chunks.reduce((n,a)=>n+a.length,0));
  }
}

