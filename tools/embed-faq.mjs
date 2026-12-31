import { readFile, writeFile } from 'node:fs/promises';

const path = new URL('../Public/help/assets/faq/generated/faq.json', import.meta.url);
const key = process.env.OPENAI_API_KEY;
const model = 'text-embedding-3-small';
const dimensions = 512;

async function embedCards() {
  const doc = JSON.parse(await readFile(path, 'utf8'));
  const input = doc.faqs.map(card =>
    [card.question, card.tags.join(', '), card.answerMd].join('\n'));
  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, dimensions, input }),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error('Embedding request failed: ' + response.status);
  const result = await response.json();
  const vectors = new Map(result.data.map(row => [row.index, row.embedding]));
  if (result.model !== model || vectors.size !== input.length) throw new Error('Unexpected embedding response');
  doc.embeddingModel = model;
  doc.faqs.forEach((card, index) => {
    const vector = vectors.get(index);
    if (!Array.isArray(vector) || vector.length !== dimensions || !vector.every(Number.isFinite)
        || !vector.some(value => value !== 0)) throw new Error('Invalid FAQ vector');
    card.embedding = vector;
  });
  await writeFile(path, JSON.stringify(doc));
  console.log('Embedded ' + input.length + ' FAQ cards with ' + model);
}

if (key) {
  await embedCards();
} else {
  console.warn('::warning::OPENAI_API_KEY missing. Publishing keyword-only FAQ cards.');
}
