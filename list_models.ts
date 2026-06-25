import * as dotenv from 'dotenv';
dotenv.config();

const apiKey = process.env.VITE_OPENROUTER_API_KEY;
if (!apiKey) {
  console.error("No API key");
  process.exit(1);
}

async function list() {
  try {
    const response = await fetch(`https://openrouter.ai/api/v1/models`);
    const data = await response.json();
    console.log(data.data.map((m: any) => m.id).join('\n'));
  } catch (e) {
    console.error(e);
  }
}
list();
