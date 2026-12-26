import fs from "fs";
import path from "path";

import { APP_ROUTES } from "../domain/routes";

const SERVER = "../../../backend/internal/adapter/primary/web/app.go";

describe("app routes", () => {
  it.each(Object.values(APP_ROUTES))("%s is served by the backend", (route) => {
    const source = fs.readFileSync(path.resolve(__dirname, SERVER), "utf8");
    expect(source).toContain(`"${route}"`);
  });
});
