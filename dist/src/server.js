// import module
import * as dotenv from "dotenv";
import { createServer } from "./utils/server.js";
// Initialize module
dotenv.config();
const app = createServer();
const port = process.env.PORT || 8000;
if (process.env.NODE_ENV !== "test") {
    app.listen(port, () => {
        console.log(`Server running and listening on port ${port}!`);
    });
}
//# sourceMappingURL=server.js.map