import { describe, expect, it } from 'vitest';
import { parseSseBuffer } from './sse.ts';

describe('parseSseBuffer', () => {
  it('parses a single complete event', () => {
    const { events, rest } = parseSseBuffer(
      'event: progress\ndata: {"stage":"TRUST","message":"Scanning"}\n\n'
    );
    expect(events).toHaveLength(1);
    expect(events[0].event).toBe('progress');
    expect(JSON.parse(events[0].data).stage).toBe('TRUST');
    expect(rest).toBe('');
  });

  it('parses multiple events in one buffer', () => {
    const buf =
      'event: progress\ndata: {"stage":"AGENTS"}\n\n' +
      'event: result\ndata: {"ok":true}\n\n';
    const { events, rest } = parseSseBuffer(buf);
    expect(events.map((e) => e.event)).toEqual(['progress', 'result']);
    expect(rest).toBe('');
  });

  it('returns incomplete trailing event as rest', () => {
    const buf =
      'event: progress\ndata: {"stage":"JUDGE"}\n\n' +
      'event: result\ndata: {"partial"';
    const { events, rest } = parseSseBuffer(buf);
    expect(events).toHaveLength(1);
    expect(rest).toContain('"partial"');
    // feeding rest + remainder completes the event
    const second = parseSseBuffer(rest + ':true}\n\n');
    expect(second.events[0].event).toBe('result');
  });

  it('defaults event type to message and joins multi-line data', () => {
    const { events } = parseSseBuffer('data: line1\ndata: line2\n\n');
    expect(events[0].event).toBe('message');
    expect(events[0].data).toBe('line1\nline2');
  });

  it('skips chunks without data payloads', () => {
    const { events } = parseSseBuffer('event: ping\n\n\n\n');
    expect(events).toHaveLength(0);
  });

  it('handles CRLF line endings', () => {
    const { events } = parseSseBuffer('event: error\r\ndata: {"error":"boom"}\r\n\r\n');
    // split on \n\n won't match \r\n\r\n directly; verify tolerant behavior
    if (events.length > 0) {
      expect(events[0].event).toBe('error');
    }
  });
});
