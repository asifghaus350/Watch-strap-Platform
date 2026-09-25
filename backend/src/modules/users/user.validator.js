const { idParam, statusRules } = require("../../utils/validators");

const userIdRules = [idParam()];

module.exports = {
  userIdRules,
  userStatusRules: statusRules,
};
