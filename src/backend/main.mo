import AccessControl "mo:caffeineai-authorization/access-control";
import MixinAuthorization "mo:caffeineai-authorization/MixinAuthorization";
import Expose "mo:caffeineai-oql/Expose";

actor {
  let accessControlState : AccessControl.AccessControlState;
  include MixinAuthorization(accessControlState, null);

  // OQL (Data Intelligence) exposure. This is a frontend-only clock app with no
  // queryable business collections — the only persisted field is
  // `accessControlState`, which is AccessControl's internal auth infrastructure
  // and not appropriate to expose as a queryable entity. The Expose mixin still
  // provides the required `schema` and `execute` query methods so the Data
  // Intelligence agent can introspect the canister.
  include Expose({
    entities = [];
  });
};
