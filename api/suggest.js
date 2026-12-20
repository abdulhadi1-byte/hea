import { handleSuggestRequest } from '../server/proxy-handler.js';

export default async function handler(req, res) {
  return handleSuggestRequest(req, res);
}
