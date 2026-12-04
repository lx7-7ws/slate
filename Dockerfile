FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /build
COPY server/pom.xml .
RUN mvn -B -q -DskipTests dependency:go-offline
COPY server/src ./src
RUN mvn -B -q -DskipTests package

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /build/target/*.jar app.jar
ENV JAVA_OPTS="-Xmx220m -XX:MaxMetaspaceSize=120m -XX:+UseSerialGC -Xss512k"
EXPOSE 8080
CMD java -Dserver.port=${PORT:-8080} $JAVA_OPTS -jar app.jar
