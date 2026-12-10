import server from "../dist/src/index.js";

server.listen(0, "127.0.0.1", () => process.send(server.address().port));
