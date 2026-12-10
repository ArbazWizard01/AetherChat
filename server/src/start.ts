import server from "./index.js";

const port = Number(process.env.PORT || 8080);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be a valid TCP port");
server.listen(port, () => console.log(`AetherChat listening on port ${port}`));
