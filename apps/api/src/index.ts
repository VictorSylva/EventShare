import { config } from './config.js';
import { initDatabase } from './db/database.js';
import { createApp } from './app.js';

initDatabase(config.dbPath);
const app = createApp();

app.listen(config.port, () => {
  console.log(
    `[EventShare API] Listening on http://localhost:${config.port} (payment mode: ${config.paymentMode}, storage: ${config.storageProvider})`,
  );
});
