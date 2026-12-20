import { handleFaviconRequest } from '../server/proxy-handler.js';

export default async function handler(req, res) {
  return handleFaviconRequest(req, res);
}
