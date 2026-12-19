## Feature 2: cart summary on an existing template

The page `site/cart.html` comes from the shop's e-commerce platform: its HTML **cannot be changed**
(no new class, no new element). Give its order summary a proper design with `target` blocks in
`style/cart-summary.vrn`:

- the cart lines (`.cart-lines li`) as a clean list: product name and price on one line, a subtle
  separator between lines;
- the summary box (`.cart-summary`) on a distinct background with rounded corners and inner spacing;
- the total (`.cart-summary .total`) larger and bold;
- the checkout button (`.cart-summary .checkout`) prominent: it is the main action of the page and
  should stand out as much as possible.
