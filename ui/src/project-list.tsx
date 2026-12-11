import { S } from "../../src/strings";
import type { SavedProject } from "../../src/projects/project.js";
import { Badge } from "./components/ui/badge";
import { Card } from "./components/ui/card";

export function ProjectList({ projects }: { projects: SavedProject[] }) {
  return <ul className="library-list">
    {projects.map((project) => <li key={project.id}>
      <Card className="library-card">
        <h3>{project.name}</h3>
        <Badge>{S.projects.types[project.type]}</Badge>
      </Card>
    </li>)}
  </ul>;
}
