export interface SseEvent {
  event: string;
  data: string;
}

/**
 * Parses a buffer of Server-Sent Events text into discrete events.
 * Returns the parsed events plus the unconsumed trailing buffer
 * (a partial event that may be completed by the next chunk).
 *
 * Events are separated by a blank line (\n\n). Each event may contain
 * `event:` and `data:` lines; multiple `data:` lines are joined per the
 * SSE spec.
 */
export function parseSseBuffer(buffer: string): { events: SseEvent[]; rest: string } {
  const events: SseEvent[] = [];
  const chunks = buffer.split('\n\n');
  const rest = chunks.pop() ?? '';

  for (const chunk of chunks) {
    if (!chunk.trim()) continue;
    let eventType = 'message';
    const dataLines: string[] = [];

    for (const line of chunk.split('\n')) {
      if (line.startsWith('event:')) {
        eventType = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        // SSE spec: strip a single optional leading space after the colon
        dataLines.push(line.slice(5).replace(/^ /, ''));
      }
    }

    const dataStr = dataLines.join('\n');
    if (dataStr) {
      events.push({ event: eventType, data: dataStr });
    }
  }

  return { events, rest };
}
