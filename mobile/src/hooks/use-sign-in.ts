import { Alert } from "react-native";
import { clearLinking, logedOut, requestLoginForGnokeyMobile, useAppDispatch } from "@gno/redux";

/** Leave guest mode for the welcome screen, which signs in when the wallet answers. */
export const useSignIn = () => {
  const dispatch = useAppDispatch();
  return async () => {
    dispatch(clearLinking());
    dispatch(logedOut());
    await dispatch(requestLoginForGnokeyMobile());
  };
};

/** The alert a guest gets in place of an action which needs an account. */
export const useSignInAlert = () => {
  const signIn = useSignIn();
  return (title: string) =>
    Alert.alert(title, undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Sign in", onPress: signIn },
    ]);
};
