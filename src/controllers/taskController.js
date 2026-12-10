const Task = require("../models/Task");
const AppError = require("../utils/AppError");
const catchAsync = require("../utils/catchAsync");

async function findOwnTask(taskId, user) {
  const task = await Task.findById(taskId);

  if (!task) {
    throw new AppError("No task found with this id", 404);
  }
  if (!task.owner.equals(user._id)) {
    throw new AppError("You are not allowed to access this task", 403);
  }

  return task;
}

exports.createTask = catchAsync(async (req, res) => {
  const { title, description, completed } = req.body;

  const task = await Task.create({ title, description, completed, owner: req.user._id });

  res.status(201).json({ status: "success", data: { task } });
});

exports.getMyTasks = catchAsync(async (req, res) => {
  const tasks = await Task.find({ owner: req.user._id }).sort({ createdAt: -1 });

  res.status(200).json({ status: "success", results: tasks.length, data: { tasks } });
});

exports.getTask = catchAsync(async (req, res) => {
  const task = await findOwnTask(req.params.id, req.user);

  res.status(200).json({ status: "success", data: { task } });
});

exports.deleteTask = catchAsync(async (req, res) => {
  const task = await findOwnTask(req.params.id, req.user);
  await task.deleteOne();

  res.status(204).end();
});
