// @ts-check
// Process liveness only. Monitoring must not query Supabase or refresh sessions.
/**
 * @param {(res: import('express').Response, status: number, data: object) => void} reply
 * @returns {import('express').RequestHandler}
 */
export function health(reply) {
  return (_req, res) => reply(res, 200, {status: 'ok'})
}
