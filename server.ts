import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

  // API Route for Gemini Extraction
  app.post("/api/extract-inventory", async (req, res) => {
    try {
      const { base64Image } = req.body;
      if (!base64Image) {
        return res.status(400).json({ error: "Image data is required" });
      }

      const model = "gemini-3-flash-preview";
      
      const systemInstruction = `
        Tu es l'Expert Système de Gestion de Patrimoine de l'ESTIN.
        Analyse cette photo de fiche d'inventaire ou d'étiquette pour extraire les données.
        
        Format d'inventaire attendu: XXXXXX/EUB/M05/2014
        
        Retourne un objet JSON structuré avec les champs suivants:
        - assets: un tableau d'objets contenant:
          - designation: string
          - inventoryNumber: string
          - quantity: number
          - status: 'Conforme' | 'Non-conforme'
          - observation: string
        - location: un objet contenant:
          - bloc: string (ex: Administratif, Pédagogique)
          - floor: string (ex: RDC, 1er Étage)
          - room: string (ex: Salle N° 06)
      `;

      const response = await ai.models.generateContent({
        model,
        contents: {
          parts: [
            { text: systemInstruction },
            { inlineData: { mimeType: "image/jpeg", data: base64Image } }
          ]
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              assets: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    designation: { type: Type.STRING },
                    inventoryNumber: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    status: { type: Type.STRING, enum: ['Conforme', 'Non-conforme'] },
                    observation: { type: Type.STRING }
                  },
                  required: ['designation', 'inventoryNumber', 'quantity', 'status']
                }
              },
              location: {
                type: Type.OBJECT,
                properties: {
                  bloc: { type: Type.STRING },
                  floor: { type: Type.STRING },
                  room: { type: Type.STRING }
                }
              }
            }
          }
        }
      });

      res.json(JSON.parse(response.text));
    } catch (error) {
      console.error("Gemini Extraction Error:", error);
      res.status(500).json({ error: "Failed to extract data from image" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
