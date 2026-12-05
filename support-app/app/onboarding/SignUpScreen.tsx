/**
 * Public self-signup is disabled. Staff accounts are created by an admin
 * (Django admin or the admin-only invite API). This route redirects to sign-in
 * so old deep links do not present a registration form.
 */
import { router, type Href } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";

export default function SignUpScreen() {
  useEffect(() => {
    router.replace("/onboarding/SigninScreen" as Href);
  }, []);

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator />
    </View>
  );
}
