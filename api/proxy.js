import { handleProxyRequest } from '../server/proxy-handler.js';

export const config = {
  api: {
    bodyParser: false,
    responseLimit: false,
  },
};

export default async function handler(req, res) {
  return handleProxyRequest(req, res);
}
