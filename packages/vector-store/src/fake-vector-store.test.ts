import { describe } from 'vitest';
import { FakeVectorStore } from './fake-vector-store.js';
import { describeVectorStoreContract } from './vector-store.contract.js';

describe('FakeVectorStore', () => {
  describeVectorStoreContract(() => Promise.resolve(new FakeVectorStore()));
});
