/*
 * Puppeteer turns every DevTools message into one string inside the 'data' handler of the pipe, where an
 * error cannot be caught. A page can make Chrome send a message above the string limit of Node (512 MB),
 * for example with console.log, and that would end the whole process.
 * `emit` is wrapped, not the listener, so Puppeteer can still remove its listener when it closes.
 * An answer without a sessionId is fine: Puppeteer then finds the session by the command id.
 */
import type { Readable } from 'node:stream';

const maxMessageBytes = 32 * 1024 * 1024;

export const messageTooLarge = 'The browser message is too large.';

export function limitMessages(pipe: Readable) {
  const emit = pipe.emit.bind(pipe);
  const forward = (message: Buffer) => emit('data', message);
  let parts: Buffer[] = [];
  let size = 0;

  function split(data: Buffer) {
    for (let start = 0, end = 0; start < data.length; start = end) {
      end = data.indexOf(0, start) + 1 || data.length;
      const wasTooLarge = size > maxMessageBytes;
      size += end - start;
      if (!wasTooLarge) parts.push(data.subarray(start, end));
      if (!wasTooLarge && size > maxMessageBytes) {
        const id = /^\{"id":(\d+)/.exec(Buffer.concat(parts).toString('latin1', 0, 30))?.[1];
        parts = [];
        const error = { code: -32000, message: messageTooLarge };
        if (id) forward(Buffer.from(`${JSON.stringify({ id: Number(id), error })}\0`));
      }
      if (data[end - 1] === 0) {
        if (parts.length) forward(Buffer.concat(parts));
        parts = [];
        size = 0;
      }
    }
    return true;
  }

  pipe.emit = (event: string | symbol, ...values: unknown[]) =>
    event === 'data' ? split(values[0] as Buffer) : emit(event, ...values);
}
