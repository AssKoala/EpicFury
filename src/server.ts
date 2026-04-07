import express from 'express';
import path from 'path';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', game: 'EpicFury Desert Storm' });
});

app.listen(PORT, () => {
  console.log(`EpicFury server running on port ${PORT}`);
});
