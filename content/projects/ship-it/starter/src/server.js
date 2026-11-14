// Written in a hurry by a teammate. It works on their laptop.
import { DatabaseSync } from 'node:sqlite';
import { createApp } from './app.js';

const port = process.env.PORT || 3000;
const readOnly = Boolean(process.env.NOTES_READ_ONLY);
const db = new DatabaseSync(process.env.DATABASE_FILE || 'notes.db');
const app = createApp({ db, readOnly });

app.listen(port, () => {
  console.log('Server started on port ' + port);
});
