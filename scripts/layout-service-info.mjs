import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
export const serviceProtocol = 3;
export const serviceCapabilities = ['extract-copy', 'translate-copy'];
export const servicePageId = root => createHash('sha256').update(resolve(root)).digest('hex').slice(0, 16);
