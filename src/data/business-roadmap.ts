/**
 * Business Roadmap — central catalog of companies / projects and the
 * databases (sheets) attached to each. Pure data, easily extensible: add
 * a Company object to the COMPANIES array and the canvas picks it up
 * automatically (auto-layout computes positions).
 */

export interface DatabaseNode {
  id: string;
  name: string;
  description: string;
  leadCount?: number;
  lastActivity?: string; // free-form: "Dnes", "12. 6. 2026"
  /** Free-form note shown in the detail panel. */
  note?: string;
  /** Optional pipeline tag — used by the detail panel to suggest a sheet. */
  pipeline?: string;
}

export interface Company {
  id: string;
  name: string;
  /** Tailwind-friendly hex accent used by both the node card and the edges. */
  accent: string; // e.g. "#2563eb"
  /** Short pitch shown on the company node + detail panel. */
  tagline?: string;
  databases: DatabaseNode[];
}

export const COMPANIES: Company[] = [
  {
    id: "eniq",
    name: "ENIQ",
    accent: "#2563eb", // blue-600
    tagline: "Digitální asistenti pro firmy a e-shopy",
    databases: [
      {
        id: "eniq-cnc-volat",
        name: "CNC VOLAT",
        description: "Databáze firem určená k obvolávání.",
        note: "Hlavní zdroj pro outbound — denní target 30 hovorů.",
      },
      {
        id: "eniq-cold-calling",
        name: "COLD CALLING",
        description: "Hlavní cold calling databáze.",
        pipeline: "POSLAT EMAIL",
        note: "Spojeno se sekcí /cold-calling v Apex OS.",
      },
      {
        id: "eniq-vlastni-sheet",
        name: "MŮJ VLASTNÍ SHEET",
        description: "Vlastní interní databáze leadů.",
        note: "Off-record kontakty, doporučení, sítě.",
      },
    ],
  },
  {
    id: "replion",
    name: "REPLION",
    accent: "#8b5cf6", // violet-500
    tagline: "Replion outreach systém",
    databases: [
      {
        id: "replion-lidy-v3",
        name: "REPLION LIDY V3",
        description: "Hlavní databáze leadů pro Replion.",
        note: "Třetí iterace — vyčištěná, plus segmentace dle ARR.",
      },
    ],
  },
  {
    id: "efitex",
    name: "EFITEX",
    accent: "#10b981", // emerald-500
    tagline: "Automotive a OEM partneři",
    databases: [
      {
        id: "efitex-automobilky",
        name: "AUTOMOBILKY",
        description: "Databáze automobilek a automotive firem.",
        note: "OEM, tier-1 dodavatelé, automotive eshopy.",
      },
    ],
  },
];

// ---------- React Flow conversion ----------

import type { Edge, Node } from "@xyflow/react";

export type RoadmapNodeData =
  | {
      kind: "company";
      company: Company;
    }
  | {
      kind: "database";
      database: DatabaseNode;
      companyId: string;
      accent: string;
    };

const COMPANY_X = 80;
const DATABASE_X = 540;
const COMPANY_Y_SPACING = 360;
const DATABASE_Y_OFFSET_BASE = -40; // first database sits slightly above company center

/** Build React Flow nodes + edges from the COMPANIES catalog. */
export function buildRoadmapGraph(companies: Company[] = COMPANIES): {
  nodes: Node<RoadmapNodeData>[];
  edges: Edge[];
} {
  const nodes: Node<RoadmapNodeData>[] = [];
  const edges: Edge[] = [];

  companies.forEach((c, i) => {
    const companyY = i * COMPANY_Y_SPACING + 40;
    nodes.push({
      id: `company-${c.id}`,
      type: "company",
      position: { x: COMPANY_X, y: companyY },
      data: { kind: "company", company: c },
    });

    const dbCount = c.databases.length;
    // Centre databases vertically around the company node.
    const stride = 120;
    const totalH = (dbCount - 1) * stride;
    const startY = companyY + DATABASE_Y_OFFSET_BASE - totalH / 2 + 40;

    c.databases.forEach((db, j) => {
      const nodeId = `db-${db.id}`;
      nodes.push({
        id: nodeId,
        type: "database",
        position: { x: DATABASE_X, y: startY + j * stride },
        data: {
          kind: "database",
          database: db,
          companyId: c.id,
          accent: c.accent,
        },
      });
      edges.push({
        id: `edge-${c.id}-${db.id}`,
        source: `company-${c.id}`,
        target: nodeId,
        type: "smoothstep",
        style: { stroke: c.accent, strokeWidth: 2 },
        animated: false,
      });
    });
  });

  return { nodes, edges };
}
