import { User } from "../../../src/models";

const apiLogin = `${Cypress.env("apiUrl")}/login`;
const apiLogout = `${Cypress.env("apiUrl")}/logout`;
const apiCheckAuth = `${Cypress.env("apiUrl")}/checkAuth`;

type TestAuthCtx = {
  authenticatedUser?: User;
};

describe("Auth API", function () {
  let ctx: TestAuthCtx = {};

  before(() => {
    // Hacky workaround to have the e2e tests pass when cy.visit('http://localhost:3000') is called
    cy.request("GET", "/");
  });

  beforeEach(function () {
    cy.task("db:seed");

    cy.database("find", "users").then((user: User) => {
      ctx.authenticatedUser = user;
    });
  });

  context("GET /checkAuth", function () {
    it("returns the authenticated user when logged in", function () {
      cy.loginByApi(ctx.authenticatedUser!.username);

      cy.request("GET", apiCheckAuth).then((response) => {
        expect(response.status).to.eq(200);
        expect(response.body.user).to.have.property("id", ctx.authenticatedUser!.id);
        expect(response.body.user).to.have.property("username", ctx.authenticatedUser!.username);
        expect(response.body.user).to.have.property("firstName");
        expect(response.body.user).to.have.property("lastName");
      });
    });

    it("returns 401 when not authenticated", function () {
      cy.request({
        method: "GET",
        url: apiCheckAuth,
        failOnStatusCode: false,
      }).then((response) => {
        expect(response.status).to.eq(401);
        expect(response.body).to.have.property("error", "User is unauthorized");
      });
    });
  });

  context("POST /logout", function () {
    it("successfully logs out an authenticated user", function () {
      cy.loginByApi(ctx.authenticatedUser!.username);

      // Verify we're authenticated first
      cy.request("GET", apiCheckAuth).its("status").should("eq", 200);

      // Logout
      cy.request("POST", apiLogout).then((response) => {
        expect(response.status).to.eq(200);
      });

      // Verify we're no longer authenticated
      cy.request({
        method: "GET",
        url: apiCheckAuth,
        failOnStatusCode: false,
      }).then((response) => {
        expect(response.status).to.eq(401);
      });
    });

    it("clears the session cookie on logout", function () {
      cy.loginByApi(ctx.authenticatedUser!.username);

      cy.getCookie("connect.sid").should("exist");

      cy.request("POST", apiLogout);

      cy.getCookie("connect.sid").should("be.null");
    });

    it("can log out when not authenticated without error", function () {
      cy.request({
        method: "POST",
        url: apiLogout,
        failOnStatusCode: false,
      }).then((response) => {
        expect(response.status).to.be.oneOf([200, 302]);
      });
    });
  });

  context("POST /login", function () {
    it("checkAuth succeeds after login with remember flag", function () {
      cy.request("POST", apiLogin, {
        username: ctx.authenticatedUser!.username,
        password: Cypress.env("defaultPassword"),
        remember: true,
      });

      cy.getCookie("connect.sid").should("have.property", "expiry");

      cy.request("GET", apiCheckAuth).then((response) => {
        expect(response.status).to.eq(200);
        expect(response.body.user).to.have.property("id", ctx.authenticatedUser!.id);
      });
    });

    it("checkAuth succeeds after login without remember flag", function () {
      cy.request("POST", apiLogin, {
        username: ctx.authenticatedUser!.username,
        password: Cypress.env("defaultPassword"),
      });

      // Session cookie should exist but without a long-lived expiry
      cy.getCookie("connect.sid").should("exist");

      cy.request("GET", apiCheckAuth).then((response) => {
        expect(response.status).to.eq(200);
        expect(response.body.user).to.have.property("id", ctx.authenticatedUser!.id);
      });
    });
  });
});
