import { createServer } from '../backend/api/dist/vercel.js';

// Export the HTTP server so Socket.IO receives upgrade events too.
export default await createServer();
