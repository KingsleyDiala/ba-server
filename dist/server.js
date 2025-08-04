// import module
import { createServer } from "./utils/server.js";
import { env } from "./config/env.js";
// Initialize module
const app = createServer();
const port = env.PORT || 8000;
if (process.env.NODE_ENV !== "test") {
    app.listen(port, () => {
        console.log(`Server running and listening on port ${port}!`);
    });
}
//# sourceMappingURL=server.js.map