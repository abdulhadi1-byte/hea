import { handleCookiesRequest } from '../server/proxy-handler.js';

export default function handler(req, res) {
  return handleCookiesRequest(req, res);
}
