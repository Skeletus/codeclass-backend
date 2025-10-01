import axios from 'axios';

type Judge0Create = {
  source_code: string;
  language_id: number; // C++ (GCC) 17 ~ 54/76/100 según instancia. Verifica en tu instancia.
  stdin?: string;
  cpu_time_limit?: number;
  memory_limit?: number; // en KB
};

export class Judge0Client {
  constructor(private baseUrl: string, private apiKey?: string) {}

  async run(payload: Judge0Create) {
    // Si tu instancia soporta wait=true, puedes obtener el resultado en la misma request
    const headers: Record<string,string> = { 'Content-Type': 'application/json' };
    if (this.apiKey) headers['X-RapidAPI-Key'] = this.apiKey;

    const { data } = await axios.post(
      `${this.baseUrl}/submissions?base64_encoded=false&wait=true`,
      payload,
      { headers, timeout: 60_000 }
    );
    return data; // { stdout, stderr, status: { id, description }, ... }
  }
}
