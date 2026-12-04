export const VIDEO_LIFECYCLE = {
  '': ['idea'],
  idea: ['draft', 'archived'],
  draft: ['approved', 'archived'],
  approved: ['draft', 'failed_qa', 'delivered', 'archived'],
  failed_qa: ['draft', 'approved', 'archived'],
  delivered: ['draft', 'approved', 'archived'],
  produced: ['draft', 'approved', 'failed_qa', 'delivered', 'archived'],
  archived: [],
}

/**
 * Where VIDEO_LIFECYCLE was copied from. The parity test below compares the fixture against
 * this source whenever the coNNtent domain is reachable; the spec is not vendored, because the
 * coNNtent blueprint now lives in its own domaiNN.
 */
export const VIDEO_LIFECYCLE_SOURCE = {
  blueprint: 'coNNtent',
  version: 'V_0-37-0',
  specPath: 'specs/bluepriNNts/coNNtent/spec_NN.md',
}
