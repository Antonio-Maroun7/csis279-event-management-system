import useAuth from "../context/useAuth";

/**
 * Renders its children only if the user has the permission:
 *   <Can permission="events:create"><Button>Create event</Button></Can>
 *
 * Only hides buttons: the API checks the same permission on every request.
 * @param {{ permission: string, children: React.ReactNode }} props
 */
const Can = ({ permission, children }) => {
  const { can } = useAuth();

  return can(permission) ? children : null;
};

export default Can;
