import { NextRequest, NextResponse } from "next/server";
import busboy from "busboy";
import { ocrImage } from "@/app/lib/cartography/vision";
import { extractCorners } from "@/app/lib/cartography/parseCoords";
import { toGeoJSON, toCSV, toWgsCorners } from "@/app/lib/cartography/geo";
import { checkLayers } from "@/app/lib/cartography/intersectLayers";

function detectMimeType(buffer: Buffer): string | null {
  if (buffer.length < 4) return null;
  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  // PNG
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  )
    return "image/png";
  // TIFF (II*\x00 or MM\x00*)
  if (
    (buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2a && buffer[3] === 0x00) ||
    (buffer[0] === 0x4d && buffer[1] === 0x4d && buffer[2] === 0x00 && buffer[3] === 0x2a)
  )
    return "image/tiff";
  return null;
}

function toBase64Url(input: string): string {
  return Buffer.from(input, "utf8")
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export async function POST(req: NextRequest) {
  return new Promise((resolve) => {
    const bb = busboy({
      headers: Object.fromEntries(req.headers.entries()),
      limits: { files: 1, fileSize: 25 * 1024 * 1024 },
    });

    let fileBuffer: Buffer | null = null;
    let fileName = "";
    let declaredMime: string | undefined;

    bb.on("file", (_, stream, info) => {
      fileName = info.filename;
      declaredMime = (info as any).mimeType || (info as any).mime || undefined;
      const chunks: Uint8Array[] = [];
      stream.on("data", (c) => chunks.push(c));
      stream.on("end", () => (fileBuffer = Buffer.concat(chunks)));
    });

    bb.on("finish", async () => {
      if (!fileBuffer || !fileName)
        return resolve(
          NextResponse.json({ error: "Aucun fichier reçu" }, { status: 400 })
        );

      const detected = detectMimeType(fileBuffer);
      const allowed = ["image/jpeg", "image/png", "image/tiff"];
      if (!detected || !allowed.includes(detected)) {
        return resolve(
          NextResponse.json(
            { error: "Le fichier n'est pas une image supportée (JPEG, PNG, TIFF)" },
            { status: 415 }
          )
        );
      }

      try {
        const ocrText = await ocrImage(fileBuffer);

        if (!ocrText || ocrText.trim().length === 0) {
          return resolve(
            NextResponse.json(
              { error: "Aucun texte détecté dans l'image." },
              { status: 400 }
            )
          );
        }

        const corners = extractCorners(ocrText);
        if (!corners || corners.length < 3) {
          return resolve(
            NextResponse.json(
              { error: "Pas assez de coins détectés", corners },
              { status: 400 }
            )
          );
        }

        const geojson = toGeoJSON(corners);
        const csvCorners = toCSV(corners, geojson);
        // Transformation en WGS84 UNIQUEMENT pour les checks internes (non renvoyée au client)
        const wgsCorners = toWgsCorners(corners);
        const layerHits = checkLayers(wgsCorners);

        // Préparation du payload pour la carte
        const handoffPayload = {
          parcel: geojson,
          name: fileName,
          layers: layerHits,
          corners, // bornes locales avec labels (x, y), pas de GPS
        };
        const handoff = toBase64Url(JSON.stringify(handoffPayload));

        // Réponse sans exposer les coordonnées WGS84 des bornes
        resolve(
          NextResponse.json({
            geojson,
            csv: csvCorners,
            handoff,
            submissionRow: {
              Nom_du_levé: fileName,
              // On stocke les coordonnées locales originales dans la ligne de soumission
              Coordonnées: JSON.stringify(corners),
              ...layerHits,
            },
          })
        );
      } catch (e: any) {
        console.error("❌ Erreur lors du traitement:", e?.message || e);
        resolve(NextResponse.json({ error: e?.message || "Erreur inconnue" }, { status: 400 }));
      }
    });

    bb.on("error", (err: unknown) => {
      resolve(
        NextResponse.json(
          { error: (err as any)?.message || "Erreur inconnue" },
          { status: 400 }
        )
      );
    });

    req.blob()
      .then((b) => b.arrayBuffer())
      .then((buf) => bb.end(Buffer.from(buf)))
      .catch((e: any) => {
        resolve(
          NextResponse.json({ error: e?.message || "Erreur lors de la lecture du fichier" }, { status: 400 })
        );
      });
  });
}