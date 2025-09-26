import { Corner } from "@/types";
export function extractCorners(text: string): Corner[] {
  // matches  B1  427094.70  712773.67
  const re = /(B\d+)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/g;
  const out: Corner[] = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    out.push({ borne: m[1], x: parseFloat(m[2]), y: parseFloat(m[3]) });
  }
  if (out.length < 3) throw new Error("❌  < 3 corners detected");
  return out;
}