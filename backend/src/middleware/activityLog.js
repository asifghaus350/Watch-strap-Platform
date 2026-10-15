const activityService = require("../modules/activity/activity.service");
const { isStaff } = require("../constants/permissions");

/**
 * Records what admins change in the back office (see activity.service for
 * which routes count). Runs for every request, but only writes for a
 * successful write request by staff (admin, operations or support).
 *
 * The route is read when the handler answers (res.json), while
 * req.baseUrl and req.route still describe it; the entry is written once
 * the response has gone, so logging never slows down or breaks a request.
 */
const activityLog = (req, res, next) => {
  const json = res.json.bind(res);

  res.json = (payload) => {
    if (isStaff(req.user) && res.statusCode < 400) {
      res.locals.activity = {
        userId: req.user.userId,
        method: req.method,
        baseUrl: req.baseUrl,
        routePath: req.route?.path,
        params: { ...req.params },
        body: req.body,
        data: payload?.data,
        // Set by a route that knows which fields really changed.
        changedFields: res.locals.changedFields,
      };
    }
    return json(payload);
  };

  res.on("finish", () => {
    if (res.locals.activity && res.statusCode < 400) activityService.record(res.locals.activity);
  });

  next();
};

module.exports = activityLog;
