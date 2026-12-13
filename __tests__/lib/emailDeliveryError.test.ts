import { DefinitiveEmailRejectionError, emailProviderError } from "@/lib/emailDeliveryError";

describe("email provider rejection classification", () => {
  it.each([400, 401, 403, 422])("classifies HTTP %i as a definite rejection", (statusCode) => {
    expect(emailProviderError({ name: "validation_error", statusCode }))
      .toBeInstanceOf(DefinitiveEmailRejectionError);
  });

  it.each([409, 429, 500, 503, null])("keeps HTTP %s unresolved", (statusCode) => {
    expect(emailProviderError({ name: "provider_error", statusCode }))
      .not.toBeInstanceOf(DefinitiveEmailRejectionError);
  });
});
