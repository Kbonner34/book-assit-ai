import { Router, type IRouter } from "express";
import healthRouter from "./health";
import booksRouter from "./books";
import manuscriptRouter from "./manuscript";
import contentRouter from "./content";
import devotionalsRouter from "./devotionals";
import optimizationRouter from "./optimization";
import calendarRouter from "./calendar";
import dashboardRouter from "./dashboard";
import storageRouter from "./storage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(booksRouter);
router.use(manuscriptRouter);
router.use(contentRouter);
router.use(devotionalsRouter);
router.use(optimizationRouter);
router.use(calendarRouter);
router.use(dashboardRouter);
router.use(storageRouter);

export default router;
