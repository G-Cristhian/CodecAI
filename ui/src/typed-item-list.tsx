import { S } from "../../src/strings";
import type { ItemType } from "../../src/item-types.js";
import { Badge } from "./components/ui/badge";
import { Card } from "./components/ui/card";

export function TypedItemList({ items }: { items: { id: string; name: string; type: ItemType }[] }) {
  return <ul className="library-list">
    {items.map((item) => <li key={item.id}>
      <Card className="library-card">
        <h3>{item.name}</h3>
        <Badge>{S.types[item.type]}</Badge>
      </Card>
    </li>)}
  </ul>;
}
