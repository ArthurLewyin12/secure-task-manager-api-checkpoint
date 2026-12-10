# Secure Task Manager API

This is my Secure Task Manager API checkpoint (Advanced Node.js and Express.js). It's a REST API where users sign up or log in (with email and password, or with Google), and then manage their own tasks. A user can only see and delete their own tasks.

It's made with Express, MongoDB (Mongoose), JWT and Passport.js.

## Run it

Node.js 18 or more and a MongoDB database are needed. I used MongoDB in Docker:

```bash
docker run -d --name task-manager-mongo -p 27017:27017 mongo:7
```

Then:

```bash
npm install
cp .env.example .env    # then put a real JWT_SECRET in it
npm start               # http://localhost:3000
npm test                # the tests, they need MongoDB running too
```

The variables of `.env`:

- `MONGO_URI`: the MongoDB connection string
- `JWT_SECRET`: the secret used to sign the tokens
- `JWT_EXPIRES_IN` and `JWT_COOKIE_DAYS`: how long the token and the cookie last (1 day)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_CALLBACK_URL`: for the Google login. Without them the Google login is turned off, and everything else works

The `.env` file is in `.gitignore`, so my secrets are not on GitHub.

## Routes

Authentication:

- `POST /auth/signup`: body `{ "name", "email", "password" }`, creates the user and logs them in
- `POST /auth/login`: body `{ "email", "password" }`
- `POST /auth/logout`: removes the cookie
- `GET /auth/me`: the logged in user (private)
- `GET /auth/google`: goes to the Google login page
- `GET /auth/google/callback`: Google comes back here, then the user is logged in

Tasks (all private):

- `POST /tasks`: body `{ "title", "description", "completed" }` (only `title` is required)
- `GET /tasks`: the tasks of the logged in user
- `GET /tasks/:id`: one task, only if it's yours
- `DELETE /tasks/:id`: delete a task, only if it's yours

## Authentication

**JWT login and signup**

- the password is hashed with bcrypt before it's saved (`pre("save")` in the User model). It has `select: false`, so it's never sent back
- at login, `bcrypt.compare` checks the password. The message is the same for a wrong email and a wrong password, so nobody can find which emails exist
- if it's OK, a JWT with the user id is created with `jwt.sign()`
- there is one token (valid 1 day), no refresh token. When it expires, the user logs in again
- the cookie options are in one place (`src/utils/authCookie.js`), so the login and the logout always use the same ones

**The cookie**

The token is sent in a cookie called `jwt`:

- `httpOnly: true`: the JavaScript of the page can't read it, so an XSS attack can't steal it
- `secure: true`: only sent over HTTPS. Browsers and curl also accept it on `localhost`
- `sameSite: "lax"`: not sent with requests coming from other websites (against CSRF)

**verifyToken middleware** (`src/middleware/verifyToken.js`)

- takes the token from the cookie (or from an `Authorization: Bearer ...` header, easier with Postman)
- checks it with `jwt.verify()`
- checks the user still exists in the database
- puts the user in `req.user` for the controllers
- every route of `/tasks` uses it with `router.use(verifyToken)`

**Google OAuth with Passport.js** (`src/config/passport.js`)

- uses `passport-google-oauth20`, with the `profile` and `email` scopes
- after the Google login, the user is found with their `googleId`. If an account already has the same email, Google is linked to it. Otherwise a new user is created (without a password)
- there is no session (`session: false`): the callback creates our own JWT cookie, like a normal login

To make it work, create OAuth credentials on https://console.cloud.google.com/apis/credentials (type "Web application") and add `http://localhost:3000/auth/google/callback` as an authorized redirect URI. Then put the client ID and secret in `.env` and open http://localhost:3000/auth/google in the browser.

## Only the owner can access a task

- when a task is created, the `owner` is `req.user._id` (from the token). An `owner` sent in the body is ignored
- `GET /tasks` only searches `{ owner: req.user._id }`
- for `GET /tasks/:id` and `DELETE /tasks/:id`, `findOwnTask()` gets the task and compares `task.owner` with the logged in user. If it's not the same, it answers `403 Forbidden`

## Security

- **helmet**: adds the security headers (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`...) and removes `X-Powered-By`
- **express-mongo-sanitize**: removes the keys starting with `$` or containing `.` from the input. So a login with `{ "email": { "$gt": "" } }` doesn't work
- **xss-clean**: escapes the HTML in the input, so `<script>` can't be saved in a task
- **express-rate-limit**:
  - login and signup: 5 tries every 15 minutes per IP, then `429 Too Many Requests`
  - the whole API: 100 requests every 15 minutes per IP
- **body limit**: `express.json({ limit: "10kb" })`
- **validation** in the Mongoose schemas: valid email, password of 8 characters or more, title required (100 characters max)...

I used Express 4 and not Express 5, because `xss-clean` and `express-mongo-sanitize` change `req.query`, and in Express 5 it can't be changed anymore. `xss-clean` is not maintained anymore, but it's the package asked in the instructions.

## Error handling

- **AppError** (`src/utils/AppError.js`): a class that extends `Error`, with a `statusCode` and a `status` ("fail" for 4xx, "error" for 5xx). Example: `throw new AppError("You are not logged in", 401)`
- **catchAsync** (`src/utils/catchAsync.js`): wraps the async controllers, so if a promise fails the error goes to `next(err)`. No try/catch in every route
- **errorHandler** (`src/middleware/errorHandler.js`): the last middleware of the app, all the errors end there. An object `knownErrors` changes the errors of Mongoose, jsonwebtoken and Express into AppErrors with a clear message:
  - invalid MongoDB id (`CastError`) -> 400
  - email already used (code `11000`) -> 409
  - Mongoose validation -> 400 with all the messages
  - wrong or expired token -> 401
  - invalid JSON -> 400, body too big -> 413
  - unknown route -> 404
  - anything else (a bug) is logged in the terminal, and the client only gets "Something went wrong on the server" with a 500

All the errors have the same format:

```json
{
  "status": "fail",
  "message": "You are not allowed to access this task"
}
```

With `NODE_ENV=development` the stack is added too, to help debugging. In production it's never sent.

## Try it with curl

`-c` saves the cookie and `-b` sends it back:

```bash
# signup
curl -c cookies.txt -X POST http://localhost:3000/auth/signup -H "Content-Type: application/json" -d '{"name":"Alice","email":"alice@test.com","password":"password123"}'

# create a task
curl -b cookies.txt -X POST http://localhost:3000/tasks -H "Content-Type: application/json" -d '{"title":"Finish the checkpoint"}'

# my tasks
curl -b cookies.txt http://localhost:3000/tasks

# delete a task
curl -b cookies.txt -X DELETE http://localhost:3000/tasks/<task id>
```

What I got when I tested it (with `NODE_ENV=production`, so without the stack):

```
POST /auth/signup     -> 201 {"status":"success","data":{"user":{"id":"6b1a...","name":"Alice","email":"alice@test.com"}}}
Set-Cookie: jwt=eyJhbGciOi...; Max-Age=86400; Path=/; HttpOnly; Secure; SameSite=Lax

POST /tasks           -> 201 {"status":"success","data":{"task":{"title":"Finish the checkpoint","completed":false,...}}}
GET /tasks            -> 200 {"status":"success","results":1,"data":{"tasks":[...]}}
GET /tasks (no token) -> 401 {"status":"fail","message":"You are not logged in"}

DELETE /tasks/:id by Bob   -> 403 {"status":"fail","message":"You are not allowed to access this task"}
DELETE /tasks/:id by Alice -> 204

POST /auth/login {"email":{"$gt":""},"password":{"$gt":""}}
-> 400 {"status":"fail","message":"email and password are required"}

6th try on /auth/login -> 429 {"status":"fail","message":"Too many tries, please try again in 15 minutes"}
```

## Tests

`npm test` runs 18 tests with `node:test` and `supertest`, on a separate database (`task-manager-test`) that is emptied before and after. They check:

- the signup, the login, the duplicate email (409) and the validation (400)
- the cookie is `HttpOnly` and `Secure`
- the routes without a token or with a wrong token (401)
- creating and listing tasks, and that an `owner` sent in the body is ignored
- another user can't see or delete a task (403), invalid id (400), unknown id (404)
- the NoSQL injection, the XSS cleaning, the helmet headers
- the rate limit on login (429)

```
# tests 18
# pass 18
# fail 0
```

## Files

```
server.js                     loads .env, connects to MongoDB, starts the server
src/
  app.js                      the middlewares and the routes
  config/passport.js          the Google strategy
  controllers/
    authController.js         signup, login, logout, me, Google callback
    taskController.js         create, list, get and delete the tasks
  middleware/
    verifyToken.js            protects the private routes
    rateLimiters.js           the 2 rate limits
    errorHandler.js           the centralized error handling
  models/
    User.js
    Task.js
  routes/
    authRoutes.js
    taskRoutes.js
  utils/
    AppError.js
    catchAsync.js
    authCookie.js             creates, reads and clears the JWT cookie
tests/api.test.js             the tests (node:test and supertest)
```
