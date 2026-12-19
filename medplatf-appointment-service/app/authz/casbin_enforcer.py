import casbin
import os

MODEL_PATH = os.path.join(os.path.dirname(__file__), "model.conf")
POLICY_PATH = os.path.join(os.path.dirname(__file__), "policy.csv")

enforcer = casbin.Enforcer(MODEL_PATH, POLICY_PATH)

def check_permission(role , path , method):
    return enforcer.enforce(role, path, method)