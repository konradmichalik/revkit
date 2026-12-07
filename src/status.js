import { findPR } from './pr.js'
import { listComments } from './comments.js'
import { pipelineState } from './checks.js'

export function status(options = {}) {
  const pr = findPR(options)
  const feedback = checkFeedback(options)
  const pipeline = pipelineState(options)
  const ready = feedback.unresolved === 0 && pipeline.state === 'success'

  return { ready, pr: { number: pr.number, url: pr.url }, feedback, pipeline }
}

function checkFeedback(options) {
  const all = listComments(options)
  const unresolved = all.filter((c) => !c.resolved)

  return {
    total: all.length,
    resolved: all.length - unresolved.length,
    unresolved: unresolved.length,
  }
}
