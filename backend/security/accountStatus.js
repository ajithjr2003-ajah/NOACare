const NEW_REGISTRATION_STATUS = "pending";

function getInactiveAccountMessage(status) {
  if (status === "pending") {
    return "Your professional account is awaiting verification. You cannot access NOACare clinical functions until approval.";
  }

  if (status === "suspended" || status === "disabled") {
    return "Your account has been suspended or disabled. Please contact the NOACare administrator.";
  }

  return "Your account is not active. Please contact the NOACare administrator.";
}

module.exports = {
  NEW_REGISTRATION_STATUS,
  getInactiveAccountMessage,
};
