import { handleHealthRequest } from '../server/proxy-handler.js';

export default function handler(req, res) {
  return handleHealthRequest(req, res);
}
