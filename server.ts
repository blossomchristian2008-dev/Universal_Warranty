import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "50mb" }));

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  // API Routes
  app.post("/api/ai/extract-warranty", async (req, res) => {
    try {
      const { productPhoto, billPhoto } = req.body;
      const parts: any[] = [];

      if (productPhoto) {
        const matches = productPhoto.match(/^data:(.+);base64,(.+)$/);
        if (matches) {
          parts.push({
            inlineData: {
              mimeType: matches[1],
              data: matches[2],
            },
          });
        }
      }

      if (billPhoto) {
        const matches = billPhoto.match(/^data:(.+);base64,(.+)$/);
        if (matches) {
          parts.push({
            inlineData: {
              mimeType: matches[1],
              data: matches[2],
            },
          });
        }
      }

      parts.push({
        text: `Analyze these images (product photo and/or receipt/bill photo) for a household appliance, electronics device, or tool. Extract warranty and product details and return ONLY a valid JSON object matching this schema:
        {
          "itemName": "string (e.g. Smart Air Purifier)",
          "brand": "string (e.g. Philips)",
          "modelNumber": "string (e.g. AC1215/20)",
          "serialNumber": "string or 'Unknown'",
          "purchaseDate": "YYYY-MM-DD (estimate if needed, default to today or recent date)",
          "warrantyMonths": 24,
          "room": "Kitchen" | "Living Room" | "Garage" | "Office" | "Laundry" | "Other",
          "replacementPart": "string or 'None' (e.g. HEPA Filter FY1410)",
          "notes": "string (brief description of warranty terms or receipt details)"
        }`,
      });

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: { parts },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              itemName: { type: Type.STRING },
              brand: { type: Type.STRING },
              modelNumber: { type: Type.STRING },
              serialNumber: { type: Type.STRING },
              purchaseDate: { type: Type.STRING },
              warrantyMonths: { type: Type.NUMBER },
              room: { type: Type.STRING },
              replacementPart: { type: Type.STRING },
              notes: { type: Type.STRING },
            },
          },
        },
      });

      const text = response.text || "{}";
      const data = JSON.parse(text);
      res.json(data);
    } catch (error: any) {
      console.error("Extract warranty error:", error);
      res.status(500).json({ error: error.message || "Failed to extract warranty details" });
    }
  });

  app.post("/api/ai/find-manual", async (req, res) => {
    try {
      const { brand, modelNumber, itemName } = req.body;
      const prompt = `Find official user manual links, manufacturer support page, or recommended replacement parts and troubleshooting steps for brand: "${brand}", model: "${modelNumber}", item: "${itemName}". Use Google Search to find accurate links and information. Return JSON with keys: "manualUrl" (string URL or search query link), "supportPhone" (string), "commonIssues" (array of strings), "tips" (string).`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              manualUrl: { type: Type.STRING },
              supportPhone: { type: Type.STRING },
              commonIssues: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              tips: { type: Type.STRING },
            },
          },
        },
      });

      const data = JSON.parse(response.text || "{}");
      res.json(data);
    } catch (error: any) {
      console.error("Find manual error:", error);
      res.status(500).json({ error: error.message || "Failed to find manual" });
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
    app.use(express.static(path.resolve(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.resolve(__dirname, "dist", "index.html"));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer();
