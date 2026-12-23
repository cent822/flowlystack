// Structure 3: which topics are close (today's chart, ../frontend/js/gallery/charts/dendro.js). Groups that join early (further left) are the most alike.
// Click a group to focus it; click again to clear. S7-R6: one group says so in words. S7-R9: an unfocused group dims its dot only; its name stays at full strength.
import { cluster as treeLayout, hierarchy } from "d3";
import { useMemo } from "react";
import { Svg, groupColour, useTip, useWidth } from "../chart-parts";
import type { TreeNode } from "../data";
import { fit, useFontReady } from "../measure";
import { setCluster } from "../store";
import { plural } from "../text";
import { useView } from "../view";

const HEIGHT = 230;

export function Dendro() {
  const { snap, words } = useView(), tree = snap.tree;
  return tree?.children ? <Tree tree={tree} /> : <p className="hint py-6 text-center">There is only one group of {words.noun}s so far, so there is nothing to compare.</p>;
}

function Tree({ tree }: { tree: TreeNode }) {
  const { filters, words } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), fonts = useFontReady(), h = HEIGHT, room = Math.min(210, w * 0.45);
  const root = useMemo(() => treeLayout<TreeNode>().size([h - 20, w - room - 20])(hierarchy(tree)), [tree, w, h, room]);
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={h} onPointerLeave={tip.hide}>
          <g transform="translate(10,10)">
            {root.links().map((l, i) => <path key={i} fill="none" strokeWidth={1.8} d={`M${l.source.y},${l.source.x}V${l.target.x}H${l.target.y}`} style={{ stroke: "var(--soft)" }} />)}
            {root.leaves().map((d) => {
              const k = d.data.cluster, on = filters.cluster == null || filters.cluster === k, name = `${d.data.name} (${d.data.value})`;
              return (
                <g key={k} data-mark="" data-group={k} transform={`translate(${d.y},${d.x})`} className="cursor-pointer" onClick={() => setCluster(filters.cluster === k ? null : k)}
                  onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [d.data.name, `${plural(d.data.value, words.noun)} · click to focus`]); }}>
                  <circle r={4 + Math.sqrt(d.data.value) * 0.35} style={{ fill: groupColour(k), opacity: on ? 1 : 0.3 }} />
                  {/* long names are cut in a narrow card; the tooltip has them whole */}
                  <text x={14} dy=".32em" style={{ fontWeight: 500 }}>{fonts ? fit(name, room - 18) : name}</text>
                </g>
              );
            })}
          </g>
        </Svg>
      )}
    </div>
  );
}
