# Problem Description

We are working with a robo-advisor who is interested in using our developer APIs to automate their managed investments (model portfolios) offering.

For a proof-of-concept, we’ve promised to deliver:

- An order splitter where they would pass us a user’s model portfolio and the amount as input to the order splitter, and we’d send them back:
  - The amount and quantity of stocks they would need to place orders for as output from the order splitter, based on the model portfolio.
- When the orders should be executed (markets are open Monday through Friday).
- Historic orders

## Example

- A partner’s user wants to invest USD 100 in a model portfolio containing 2 stocks: AAPL and TSLA, which make up 60% and 40% of the model portfolio respectively.
- The order splitter should respond back with the amount (i.e. $60 of AAPL and $40 of TSLA) and the corresponding number of shares to be purchased for each stock based on the stock price at time of purchase.

# Requirements

## Functional Requirements

- Develop an API endpoint or endpoints that:
  - Accepts the model portfolio and the total amount to be purchased/sold as input.
  - Responds back with a breakdown of the amount and number of shares to purchase/sell for each stock in the model portfolio and when to execute the orders.
  - Returns historic orders.
- Internally, we should be able to configure the number of decimal places allowed for the quantity of shares to be purchased/sold (e.g. we may accept buy/sell orders for shares up to 3 decimal places today, but may change that to allow up to 7 decimal places in future).
- For simplicity, we’ll fix the price of any stock to $100. However, if the partner decides to pass the market price for the stocks within the model portfolio, it should take priority over the fixed price we have defined.

## Technical Requirements

- The API design must follow RESTful conventions.
- You have to define the endpoints and specify how you would take in data (i.e. format, data type, etc.).
- Performance is important. Instrument the response times in milliseconds so that this is visible in the console.
- The endpoint should be flexible in its design. It should allow for different model portfolios and different order types (BUY or SELL).
- Data should not survive application restart.
