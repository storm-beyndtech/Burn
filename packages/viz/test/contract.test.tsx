// @vitest-environment jsdom
import { fireEvent, render } from "@testing-library/react";
import { type SelectionStore, useSelection } from "../src/store/selection";
import { type ContractView, readMarked, selectionContract } from "./contract";

const W1 = "wallet:solana:7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV";
const W2 = "wallet:solana:9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

/** A stand-in view: one button per node, pressed when selected, marked when hovered. */
function DummyList({ store, ids }: { store: SelectionStore; ids: readonly string[] }) {
  const selected = useSelection((state) => state.selectedIds, store);
  const hovered = useSelection((state) => state.hoveredId, store);
  const { select, hover } = store.getState();
  return (
    <ul>
      {ids.map((id) => (
        <li key={id}>
          <button
            type="button"
            data-node-id={id}
            aria-pressed={selected.includes(id)}
            data-hovered={hovered === id}
            onClick={() => select([id])}
            onMouseEnter={() => hover(id)}
            onMouseLeave={() => hover(null)}
          >
            {id}
          </button>
        </li>
      ))}
    </ul>
  );
}

const dummy = (name: string): ContractView => ({
  name,
  mount(store, container) {
    render(<DummyList store={store} ids={[W1, W2]} />, { container });
    const button = (id: string) => {
      const found = container.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
      if (!found) throw new Error(`${name} shows no ${id}`);
      return found;
    };
    return {
      select: (id) => fireEvent.click(button(id)),
      hover: (id) => {
        if (id) fireEvent.mouseEnter(button(id));
        else for (const each of [W1, W2]) fireEvent.mouseLeave(button(each));
      },
      selected: () => readMarked(container, "aria-pressed"),
      hovered: () => readMarked(container, "data-hovered")[0] ?? null,
    };
  },
});

selectionContract(dummy("first dummy view"), dummy("second dummy view"), [W1, W2]);
