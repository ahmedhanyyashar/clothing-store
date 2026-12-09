-- An account with an order still on its way cannot be deleted. When any other
-- account is deleted, its orders stay as records of the sale and lose the
-- customer's personal details. The rule lives here so that every way of
-- deleting a user follows it.
CREATE FUNCTION "order_rules_on_user_delete"() RETURNS trigger AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "order"
    WHERE "userId" = OLD."id"
      AND "status" IN ('PENDING', 'CONFIRMED', 'SHIPPED')
  ) THEN
    RAISE EXCEPTION 'user % has an order that is not delivered or cancelled', OLD."id"
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE "order"
  SET "shipName" = 'Deleted customer',
      "shipPhone" = '',
      "shipLine1" = 'Deleted',
      "shipLine2" = NULL,
      "shipCity" = 'Deleted',
      "shipRegion" = NULL,
      "shipPostalCode" = NULL,
      "shipNotes" = NULL
  WHERE "userId" = OLD."id";

  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "user_delete_order_rules"
  BEFORE DELETE ON "user"
  FOR EACH ROW EXECUTE FUNCTION "order_rules_on_user_delete"();
