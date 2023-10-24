import { createService } from "./service.js";
import express from "express";
const service = await createService();
const host = express();
host.get("/", (_req, res) => res.redirect("/apps/invoiceforge/"));
host.use("/apps/invoiceforge", service.app);
