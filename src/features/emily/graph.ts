// A small knowledge graph: things on campus (places, foods, events, clubs,
// menu items, features) as nodes, and facts as labelled edges between them:
//
//   Swan Hall --has--> elevator        Taste of Korea --serves--> boba
//   Ram's Den --in--> Memorial Union   Club Fair --at--> Memorial Union
//
// Stored as adjacency lists both ways (out and in), keyed by relation, so
// "what serves coffee?" and "what does High 1 serve?" are both one lookup:
// O(1) to find the node, O(d) to read its d edges of that kind.

export type NodeType = 'place' | 'category' | 'food' | 'feature' | 'event' | 'club' | 'item' | 'perk';
export type Relation = 'is' | 'in' | 'has' | 'serves' | 'at' | 'by' | 'offers';

export type GraphNode<P = Record<string, unknown>> = { id: string; type: NodeType; name: string; props: P };
export type Edge = { from: string; rel: Relation; to: string };

export class KnowledgeGraph {
  private nodes = new Map<string, GraphNode>();
  private outEdges = new Map<string, Map<Relation, string[]>>();
  private inEdges = new Map<string, Map<Relation, string[]>>();
  private edgeCount = 0;
  /** Edges read since the counter was last reset (for the Performance page). */
  touched = 0;

  get size() {
    return { nodes: this.nodes.size, edges: this.edgeCount };
  }

  addNode<P extends object>(id: string, type: NodeType, name: string, props?: P) {
    if (!this.nodes.has(id)) this.nodes.set(id, { id, type, name, props: (props ?? {}) as Record<string, unknown> });
    return id;
  }

  node<P = Record<string, unknown>>(id: string): GraphNode<P> | undefined {
    return this.nodes.get(id) as GraphNode<P> | undefined;
  }

  addEdge(from: string, rel: Relation, to: string) {
    const add = (index: Map<string, Map<Relation, string[]>>, a: string, b: string) => {
      let byRel = index.get(a);
      if (!byRel) index.set(a, (byRel = new Map()));
      let list = byRel.get(rel);
      if (!list) byRel.set(rel, (list = []));
      if (list.includes(b)) return false;
      list.push(b);
      return true;
    };
    if (add(this.outEdges, from, to)) {
      add(this.inEdges, to, from);
      this.edgeCount++;
    }
  }

  /** Where an edge of this kind leads from a node: Swan Hall --has--> ?. O(d). */
  out(id: string, rel: Relation): string[] {
    const list = this.outEdges.get(id)?.get(rel) ?? [];
    this.touched += list.length;
    return list;
  }

  /** What leads to a node by this kind of edge: ? --serves--> coffee. O(d). */
  into(id: string, rel: Relation): string[] {
    const list = this.inEdges.get(id)?.get(rel) ?? [];
    this.touched += list.length;
    return list;
  }

  has(from: string, rel: Relation, to: string) {
    return this.out(from, rel).includes(to);
  }
}
