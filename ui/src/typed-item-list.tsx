import { S } from "../../src/strings";
import type { ProjectType } from "../../src/projects/project.js";
import { Badge } from "./components/ui/badge";
import { Card } from "./components/ui/card";

export function TypedItemList({ items }: { items: { id: string; name: string; type: ProjectType }[] }) {
  return <ul className="library-list">
    {items.map((item) => <li key={item.id}>
      <Card className="library-card">
        <h3>{item.name}</h3>
        <Badge>{S.projects.types[item.type]}</Badge>
      </Card>
    </li>)}
  </ul>;
}
