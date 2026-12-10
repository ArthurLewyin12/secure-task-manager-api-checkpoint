const express = require("express");
const taskController = require("../controllers/taskController");
const verifyToken = require("../middleware/verifyToken");

const router = express.Router();

router.use(verifyToken);

router.route("/").get(taskController.getMyTasks).post(taskController.createTask);
router.route("/:id").get(taskController.getTask).delete(taskController.deleteTask);

module.exports = router;
