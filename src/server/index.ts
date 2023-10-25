import { createService } from "./service.js";
import express from "express";
const service = await createService();
const host = express();
host.get("/", (_req, res) => res.redirect("/apps/invoiceforge/"));
host.use("/apps/invoiceforge", service.app);
const server = host.listen(Number(process.env.PORT ?? 4022), "0.0.0.0", () =>
  console.log("invoiceforge listening"),
);
process.once("SIGTERM", () => {
  server.close();
  void service.dispose();
});
